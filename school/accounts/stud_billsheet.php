<?php
	include_once("../connections/connection.php");
	//get members in the class
	$class = $_POST['class'];
	
	
	$csession = $_POST['sess'];
	
	$yr = substr($csession,0,4);
	$trm = substr($csession,4,1);
	
	
	$query_session = mysql_query("SELECT session, year from schoolinfo.academic_year WHERE next_session = '$csession'");
	$gt_session = mysql_fetch_assoc($query_session);
	$year = $gt_session['year'];
	
	// get all fees for that term
	$term_fees_query = mysql_query("SELECT t2.regno, concat(t2.lname, ' ', t2.fname, ' ', IFNULL(t2.mname, '')) as name, t1.studid,
									t1.session, t1.cid, arrears, sch_fees, extra_classes, comp_levy, sports, maintain, pta, oth1, 
									oth2, oth3, oth4, oth5, oth6, oth7, oth8, oth9, oth10, oth11, oth12, term_fees, total_amount,
									amount_left 
									from schoolacc.student_fees_list as t1
									left JOIN schoolinfo.student_tb as t2 on t2.studid = t1.studid
									where t1.session ='$csession' and t1.cid ='$class'
									order by t2.lname");
	
	
	
	$oth_query = mysql_query("SELECT * from schoolacc.oth_fees_head");
	$oth_fetch = mysql_fetch_array($oth_query);
	
		
?>


<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>St Francis' - Bill sheet</title>
<style type="text/css">
.font_foot {
	font-family: "Times New Roman", Times, serif;
}
.font_fot {
	font-size: 12px;
	font-weight: bold;
}
.f {
	font-weight: bold;
}
body p {
	font-size: 12px;
}
body p {
	font-family: "Times New Roman", Times, serif;
}
.THFG {
	font-size: 11px;
	font-weight: bold;
}
body p {
	font-weight: bold;
}
GFGG {
	font-weight: bold;
}
Boldg {
	font-weight: bold;
}
.bjd {
	font-weight: bold;
}
.ng {
	font-weight: bold;
}
.ng {
	font-weight: bold;
}
.ng {
	font-weight: normal;
}
.ng {
	font-weight: bold;
}
.ng {
	font-weight: bold;
}
.gf {
	font-weight: bold;
	color: #000;
}
.align_right {
	text-align: right;
}
</style>
</head>

<body>
<?php   
	while($fetch_fees_query = mysql_fetch_array($term_fees_query))
	{
		//get level
		
		$query_level = mysql_query("SELECT level  from schoolinfo.level as t1
									left JOIN schoolinfo.class as t2 on t2.levelid = t1.levelid
									WHERE t2.cid = '$class'");
		$name_level = mysql_fetch_array($query_level);
		
		//get class
		$cl = $fetch_fees_query['cid'];
		$query_class = mysql_query("SELECT class from schoolinfo.class WHERE cid ='$cl'");
		$name_class = mysql_fetch_assoc($query_class);
		
		// get total fees for each level
		
?>
<table border="0" width="98%" align="center" cellspacing="0" >

	<tr> 
    	<td width="17%" rowspan="5" align="right"><img src="../image/Jasikan Logo Logo 2.JPG" height="100" width="110" /></td>
        <td align="left" colspan="4" style="font-size:28px"><strong>ST. FRANCIS' COMPLEX SCHOOL </strong></td>
    </tr>
    <tr> 
    	<td width="22%"><strong>P. O. BOX 136  </strong></td>
    	<td align="right" class="THFG" colspan="2">LEAD DON'T BE LED</td>
    	<td width="25%">&nbsp;</td>
    </tr>
    <tr> 
    	<td colspan="4"><strong>JASIKAN BUEM </strong></td>
        
    </tr>
    <tr> 
    	
        <td align="left" colspan="4">Tel: 0242911808, 0246504604, 0243404027</td>
       
    </tr>
    <tr> 
    	
        <td align="left" colspan="4">Email: jasikanstfrancis@yahoo.com</td>
    
    </tr>
    <tr> 
    	<td colspan="5"> <hr style="color:#903" /> </td>
         </tr>
    <tr> 
    	 <td colspan="5" align="center" style="text-decoration:underline; font-size:16px; font-weight:bold" ><br />
         	BILL SHEET

   	     <p>&nbsp;</p></td>
         
    
     </tr>
    <tr> 
    	 <td colspan="3"> Name of Pupil :<strong> <?php echo $fetch_fees_query['name'] ?> </strong></td>
         <td colspan="2"> Student ID : <strong > <?php echo $fetch_fees_query['regno']; ?> </strong></td>
     </tr>
     
     <tr> 
    	 <td colspan="2"> Level: 
      <strong> <?php  echo $name_level['level']; ?></strong></td>
         <td colspan="3">Class: 
         <strong><?php  echo  $name_class['class']; ?></strong>
         </td>
 
     </tr>
     <tr> 
    	 <td colspan="2">Academic Year : <strong><?php 
		 				
						$tyr1 = $yr - 1;
						echo $tyr1 . '/'. $yr;
		 
		 
		 ?></strong></td>
         <td colspan="3">Term :  <strong><?php 
		 
		 	if($trm ==1)
			{
			echo " FIRST";
			}
			else if ($trm ==2)
			{
				echo " SECOND";
			}
			else if ($trm == 3)
			{
				echo "THIRD";
				
			}
		 
		  ?></strong></td>
 
   </tr>
    <tr> 
    	 <td colspan="5"> <hr style="color:#903" /></td>
         
  
               
    </tr>
    <tr style="background-color:#666; color:#FFF; font-weight:bold"> 
    	 <td colspan="2"> Fees Name</td>
         <td colspan="3">Amount (GH₵) </td>
    </tr>
    
    <tr style="background-color:#ECECEC"> 
    	 <td colspan="2"> Arrears</td>
         <td width="16%" colspan="1" class="align_right"><?php  $arss =  $fetch_fees_query['arrears'];
		 														if($arss ==0)
																{
																	echo "-";
																}
																else
																{
																	echo $arss;
																}
														 ?> </td>
         <td colspan="2"> </td>
    </tr>
    
    <tr> 
    	 <td colspan="2"> Tuition Fees</td>
         <td width="16%" colspan="1" class="align_right"><?php  echo $fetch_fees_query['sch_fees']; ?> </td>
         <td colspan="2"> </td>
    </tr>
    
     <tr style="background-color:#ECECEC"> 
    	 <td colspan="2"> I. C. T.  Levy</td>
         <td colspan="1" class="align_right"> <?php  echo $fetch_fees_query['comp_levy']; ?></td>
          <td colspan="2"> </td>
    </tr>
    
     <tr> 
    	 <td colspan="2"> Extra Classes Fees</td>
         <td colspan="1" class="align_right"> <?php  echo $fetch_fees_query['extra_classes']; ?></td>
          <td colspan="2"> </td>
    </tr>
    
     <tr style="background-color:#ECECEC"> 
    	 <td colspan="2">Sports Fees</td>
         <td colspan="1" class="align_right"> <?php  echo $fetch_fees_query['sports']; ?></td>
          <td colspan="2"> </td>
    </tr>
    
     <tr> 
    	 <td colspan="2"> Maintenance / Development Fees</td>
         <td colspan="1" class="align_right"><?php  echo $fetch_fees_query['maintain']; ?> </td>
          <td colspan="2"> </td>
    </tr>
    
     <tr style="background-color:#ECECEC"> 
    	 <td colspan="2"> P. T. A. Levy</td>
         <td colspan="1" class="align_right"> <?php  echo $fetch_fees_query['pta']; ?></td>
          <td colspan="2"> </td>
    </tr>
    	
        <?php
		if ($oth_fetch['oth1'] != "")
		{
		?>
     <tr> 
    	 <td colspan="2"> <?php echo $oth_fetch['oth1'];  ?></td>
         <td colspan="1" class="align_right"> <?php  echo $fetch_fees_query['oth1']; ?></td>
          <td colspan="2"> </td>
    </tr>
    <?php
		}
		if($oth_fetch['oth2'] != "")
		{
	?>
     <tr style="background-color:#ECECEC"> 
    	 <td colspan="2"> <?php echo $oth_fetch['oth2'];  ?></td>
         <td colspan="1" class="align_right"><?php  echo $fetch_fees_query['oth2']; ?> </td>
          <td colspan="2"> </td>
    </tr>
    <?php
		}
		if($oth_fetch['oth3'] != "")
		{
	?>
     <tr> 
    	 <td colspan="2"> <?php echo $oth_fetch['oth3'];  ?></td>
         <td colspan="1" class="align_right"><?php  echo $fetch_fees_query['oth3']; ?> </td>
          <td colspan="2"> </td>
    </tr>
    <?php
		}
		if($oth_fetch['oth4'] != "")
		{
	?>
     <tr style="background-color:#ECECEC"> 
    	 <td colspan="2"> <?php echo $oth_fetch['oth4'];  ?></td>
         <td colspan="1" class="align_right"><?php  echo $fetch_fees_query['oth4']; ?> </td>
          <td colspan="2"> </td>
    </tr>
    <?php
		}
		if($oth_fetch['oth5'] != "")
		{
	?> 
    <tr> 
    	 <td colspan="2"> <?php echo $oth_fetch['oth5'];  ?></td>
         <td colspan="1" class="align_right"><?php  echo $fetch_fees_query['oth5']; ?> </td>
          <td colspan="2"> </td>
    </tr>
    <?php
		}
		if($oth_fetch['oth6'] != "")
		{
	?>
     <tr style="background-color:#ECECEC"> 
    	 <td colspan="2"> <?php echo $oth_fetch['oth6'];  ?></td>
         <td colspan="1" class="align_right"><?php  echo $fetch_fees_query['oth6']; ?> </td>
          <td colspan="2"> </td>
    </tr>
    <?php
		}
		if($oth_fetch['oth7'] != "")
		{
	?>
     <tr> 
    	 <td colspan="2"> <?php echo $oth_fetch['oth7'];  ?></td>
         <td colspan="1" class="align_right"><?php  echo $fetch_fees_query['oth7']; ?> </td>
          <td colspan="2"> </td>
    </tr>
    <?php
		}
		if($oth_fetch['oth8'] != "")
		{
	?>
     <tr style="background-color:#ECECEC"> 
    	 <td colspan="2"> <?php echo $oth_fetch['oth8'];  ?></td>
         <td colspan="1" class="align_right"><?php  echo $fetch_fees_query['oth8']; ?> </td>
          <td colspan="2"> </td>
    </tr>
    <?php
		}
		if($oth_fetch['oth9'] != "")
		{
	?>
     <tr > 
    	 <td colspan="2"> <?php echo $oth_fetch['oth9'];  ?></td>
         <td colspan="1" class="align_right"><?php  echo $fetch_fees_query['oth9']; ?></td>
          <td colspan="2"> </td>
    </tr>
    <?php
		}
		if($oth_fetch['oth10'] != "")
		{
	?>
     <tr style="background-color:#ECECEC"> 
    	 <td colspan="2"> <?php echo $oth_fetch['oth10'];  ?></td>
         <td colspan="1" class="align_right"><?php  echo $fetch_fees_query['oth10']; ?> </td>
          <td colspan="2"> </td>
    </tr>
    <?php
		}
		if($oth_fetch['oth11'] != "")
		{
	?>
     <tr > 
    	 <td colspan="2"> <?php echo $oth_fetch['oth11'];  ?></td>
         <td colspan="1" class="align_right"> <?php  echo $fetch_fees_query['oth11']; ?></td>
          <td colspan="2"> </td>
    </tr>
    <?php
		}
		if($oth_fetch['oth12'] != "")
		{
	?>
     <tr style="background-color:#ECECEC"> 
    	 <td colspan="2"> <?php echo $oth_fetch['oth12'];  ?></td>
         <td colspan="1" class="align_right"> <?php  echo $fetch_fees_query['oth12']; ?></td>
          <td colspan="2"> </td>
    </tr>
    <?php
		}
		
	?>
    <tr> <td colspan="5">&nbsp; </td></tr>
    <tr style="background-color:#666; color:#FFF; font-weight:bold">
    	<td colspan="2"> TOTAL BILL</td>
        <td align="right"><?php echo  $fetch_fees_query['total_amount'];  ?> </td>
        <td colspan="2"> </td>
    </tr>
    
    <tr> 
   	  <td colspan="5" style="font-size:12px" align="left"><p>
        <br />
        <ul>
       	    <li>Present this bill sheet when making payment of your school fees.</li>
        
          <li> Please make full or at least half payment at the beginning school's term.</li>
          <li> Demand an official school receipt after payment of fees.</li>
          <li>  Fees paid are not refundable.</li>
          <li>Parents can as well pay their fees through the school's account : <strong>Account Number &quot;5041180000607&quot;</strong>, <strong>Account Name: &quot;Jasikan St. Francis' Complex School&quot;</strong>, and present the payment receipt. </li>
        </ul>
        
        
        </p> </td>
    </tr>
    
    <tr align="center">
    <td colspan="4"> </td> 
    <td colspan="1">&nbsp;</td>
    </tr>
    <tr align="center">
    <td colspan="4"> </td> 
    <td colspan="1"> ..<img src="../setting/head_viewpics.php?id=1" alt="student picture" height="50" width="190" id="pics"/>....</td>
    </tr>
    <tr align="center">
    <td colspan="4"> </td> 
    <td colspan="1"> (ADMINISTRATOR)</td>
    </tr>
</table>
	<br style="page-break-after:always" />
<?php
	}
	
?>
<?php
	
	mysql_close($schoolcon);
	?>	
</body>
</html>