<?php
	include_once("../connections/connection.php");
	//get members in the class
	//get current session 
	/*$qu_ses = mysql_query("SELECT session from schoolassess.current_session");
	$sess = mysql_fetch_array($qu_ses);*/
	$gt_sess = $_POST['session'];
	$dstatus  = $_POST['dstatus'];
	$yr = substr($gt_sess,0,4);
	// get all fees for that term
	$term_fees_query = mysql_query("SELECT * from schoolacc.term_fees
									where session ='$gt_sess' and st = '$dstatus'
									order by levelid");
	
	
	
	$oth_query = mysql_query("SELECT * from schoolacc.oth_fees_head");
	$oth_fetch = mysql_fetch_array($oth_query);
	
		
?>


<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>term's fees</title>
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
		// get student details from the database
		$query_session = mysql_query("SELECT session, year from schoolassess.current_session");
		$gt_session = mysql_fetch_assoc($query_session);
		$csession = $gt_sess;
		
		//get level
		$lv = $fetch_fees_query['levelid'];
		$query_level = mysql_query("SELECT level from schoolinfo.level WHERE levelid ='$lv'");
		$name_level = mysql_fetch_array($query_level);
		
		//get class
		$cl = $fetch_fees_query['cid'];
		$query_class = mysql_query("SELECT class from schoolinfo.class WHERE cid ='$cl'");
		$name_class = mysql_fetch_assoc($query_class);
		
		// get total fees for each level
		if($cl ==0)
		{
		$query_total = mysql_query("SELECT sch_fees + extra_classes + comp_levy + sports + maintain + pta + oth1 + oth2 + oth3 +
									oth4 + oth5 + oth6 + oth7 + oth8 + oth9 + oth10 + oth11 + oth12 as total
									 from schoolacc.term_fees where	levelid = '$lv' and session ='$csession' and st = '$dstatus'");
		$total_fetch = mysql_fetch_assoc($query_total);
		}
		else
		{
			$query_total = mysql_query("SELECT sch_fees + extra_classes + comp_levy + sports + maintain + pta + oth1 + oth2 + oth3 +
									oth4 + oth5 + oth6 + oth7 + oth8 + oth9 + oth10 + oth11 + oth12 as total
									 from schoolacc.term_fees where	levelid = '$lv' and session ='$csession' and cid ='$cl' and st = '$dstatus'");
		$total_fetch = mysql_fetch_assoc($query_total);
		}

?>
<table border="0" width="98%" align="center" cellspacing="0" >

	<tr> 
    	<td width="17%" rowspan="5" align="right"><img src="../image/Jasikan Logo Logo 2.JPG" height="100" width="110" /></td>
        <td align="left" colspan="4" style="font-size:28px"><strong>ST. FRANCIS' COMPLEX SCHOOL </strong></td>
    </tr>
    <tr> 
    	<td width="22%"><strong>P. O. BOX 136  </strong></td>
    	<td align="right" class="THFG" colspan="2">LEAD DON'T BE LED</td>
    	<td width="24%">&nbsp;</td>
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
         	TERM'S FEES FOR <?php  
			
							$tyr1 = $yr - 1;
						echo $tyr1 . '/'. $yr; ?> ACADEMIC YEAR
         </td>
         
    
     </tr>
      <tr> 
    	 <td colspan="5" align="center" valign="middle" style="text-decoration:underline; font-size:28px; font-weight:bold"><strong>
         			<?php
							if ($dstatus == 'Day')
							{
									echo "Day Fees";
							}
							else
							{
								echo "Boarding Fees";
							}
					?>
         
         </strong></td>
     </tr>
     <tr> 
    	 <td colspan="5" align="left" valign="middle" style="font-size:28px"><strong>Admission fee - GH₵ 50.00</strong></td>
     </tr>
    <tr> 
    	 <td colspan="2"> Level : <?php  echo $name_level['level']; ?></td>
         <td colspan="3"><?php  
		 					if(mysql_num_rows($query_class)!='')
							
							echo "Class: ". $name_class['class'];
		 					?> </td>
 
     </tr>
     
     <tr> 
    	 <td colspan="2">&nbsp;</td>
         <td colspan="3">&nbsp;</td>
 
     </tr>
    <tr> 
    	 <td colspan="5"> <hr style="color:#903" /></td>
         
  
               
    </tr>
    <tr style="background-color:#666; color:#FFF; font-weight:bold"> 
    	 <td colspan="2"> Fees Name</td>
         <td colspan="3">Amount (GH₵) </td>
    </tr>
    
    <tr> 
    	 <td colspan="2"> Tuition Fees</td>
         <td width="18%" colspan="1" class="align_right"><?php  echo $fetch_fees_query['sch_fees']; ?> </td>
         <td colspan="2"> </td>
    </tr>
    
     <tr style="background-color:#CCC"> 
    	 <td colspan="2"> I. C. T. Development Levy</td>
         <td colspan="1" class="align_right"> <?php  echo $fetch_fees_query['comp_levy']; ?></td>
          <td colspan="2"> </td>
    </tr>
    
     <tr> 
    	 <td colspan="2"> Extra Classes Fees</td>
         <td colspan="1" class="align_right"> <?php  echo $fetch_fees_query['extra_classes']; ?></td>
          <td colspan="2"> </td>
    </tr>
    
     <tr style="background-color:#CCC"> 
    	 <td colspan="2">Sports Fees</td>
         <td colspan="1" class="align_right"> <?php  echo $fetch_fees_query['sports']; ?></td>
          <td colspan="2"> </td>
    </tr>
    
     <tr> 
    	 <td colspan="2"> Maintenance Fees</td>
         <td colspan="1" class="align_right"><?php  echo $fetch_fees_query['maintain']; ?> </td>
          <td colspan="2"> </td>
    </tr>
    
     <tr style="background-color:#CCC"> 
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
     <tr style="background-color:#CCC"> 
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
     <tr style="background-color:#CCC"> 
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
     <tr style="background-color:#CCC"> 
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
     <tr> 
    	 <td colspan="2"> <?php echo $oth_fetch['oth8'];  ?></td>
         <td colspan="1" class="align_right"><?php  echo $fetch_fees_query['oth8']; ?> </td>
          <td colspan="2"> </td>
    </tr>
    <?php
		}
		if($oth_fetch['oth9'] != "")
		{
	?>
     <tr style="background-color:#CCC"> 
    	 <td colspan="2"> <?php echo $oth_fetch['oth9'];  ?></td>
         <td colspan="1" class="align_right"><?php  echo $fetch_fees_query['oth9']; ?></td>
          <td colspan="2"> </td>
    </tr>
    <?php
		}
		if($oth_fetch['oth10'] != "")
		{
	?>
     <tr> 
    	 <td colspan="2"> <?php echo $oth_fetch['oth10'];  ?></td>
         <td colspan="1" class="align_right"><?php  echo $fetch_fees_query['oth10']; ?> </td>
          <td colspan="2"> </td>
    </tr>
    <?php
		}
		if($oth_fetch['oth11'] != "")
		{
	?>
     <tr style="background-color:#CCC"> 
    	 <td colspan="2"> <?php echo $oth_fetch['oth11'];  ?></td>
         <td colspan="1" class="align_right"> <?php  echo $fetch_fees_query['oth11']; ?></td>
          <td colspan="2"> </td>
    </tr>
    <?php
		}
		if($oth_fetch['oth12'] != "")
		{
	?>
     <tr> 
    	 <td colspan="2"> <?php echo $oth_fetch['oth12'];  ?></td>
         <td colspan="1" class="align_right"> <?php  echo $fetch_fees_query['oth12']; ?></td>
          <td colspan="2"> </td>
    </tr>
    <?php
		}
		
	?>
    <tr> <td colspan="5">&nbsp; </td></tr>
    <tr style="background-color:#666; color:#FFF; font-weight:bold">
    	<td colspan="2"> GRAND TOTAL</td>
        <td align="right"><?php echo $total_fetch['total'];  ?> </td>
        <td colspan="2"> </td>
    </tr>
    
    
    
    <tr>
    	<td height="78" colspan="5"><p>&nbsp; </p>
        <p> </p>
        
        BOOKS AND MATERIALS NEEDED FOR EACH LEVEL </td>
    </tr>
    
    <tr style="background-color:#666; color:#FFF; font-weight:bold">
    <td colspan="2">Item </td>
    <td> Number Needed</td>
    <td width="19%"> Unit Cost (GH₵)</td>
    <td> Total Cost (GH₵)</td>
     </tr>
    <?php
	
		$sp_he = mysql_query("SELECT * from schoolacc.suplent_head");
		$sup_head = mysql_fetch_array($sp_he);
		$qu_sup = mysql_query("SELECT oth1, oth2, oth3, oth4, oth5, oth6, oth7, oth8, oth9, oth10, oth11, oth1,
							num1, num2, num3, num4, num5, num6, num7, num8, num9, num10, num11, num12,
							oth1*num1 as su1, oth2*num2 as su2, oth3*num3 as su3,oth4*num4 as su4,
							oth5*num5 as su5,oth6*num6 as su6,oth7*num7 as su7,oth8*num8 as su8,
							oth9*num9 as su9 , oth10*num10 as su10, oth11*num11 as su11, oth12*num12 as su12 
							from schoolacc.term_suplent
							WHERE levelid = '$lv' and session = '$csession'");
		$ft_sup = mysql_fetch_array($qu_sup);
		if($sup_head['oth1'] != '')
		{
	?>
    <tr> 
    	 <td colspan="2"> <?php echo $sup_head['oth1'];  ?></td>
         <td colspan="1" align="center" valign="middle"> <?php  echo $ft_sup['num1']; ?></td>
          <td align="center"><?php  echo $ft_sup['oth1']; ?> </td>
          <td align="center"><?php  echo $ft_sup['su1']; ?></td>
    </tr>
    <?php
		}
		if($sup_head['oth2'] != "")
		{
	?>
     <tr style="background-color:#CCC"> 
   	   <td colspan="2"> <?php echo $sup_head['oth2'];  ?></td>
         <td colspan="1" align="center" valign="middle"><?php  echo $ft_sup['num2']; ?> </td>
          <td align="center"> <?php  echo $ft_sup['oth2']; ?></td>
          <td align="center"><?php  echo $ft_sup['su2']; ?></td>
    </tr>
    <?php
		}
		if($sup_head['oth3'] != "")
		{
	?>
     <tr> 
   	   <td colspan="2"> <?php echo $sup_head['oth3'];  ?></td>
         <td colspan="1" align="center" valign="middle"><?php  echo $ft_sup['num3']; ?> </td>
          <td align="center"><?php  echo $ft_sup['oth3']; ?> </td>
          <td align="center"><?php  echo $ft_sup['su3']; ?></td>
    </tr>
    <?php
		}
		if($sup_head['oth4'] != "")
		{
	?>
     <tr style="background-color:#CCC"> 
   	   <td colspan="2"> <?php echo $sup_head['oth4'];  ?></td>
         <td colspan="1" align="center" valign="middle"><?php  echo $ft_sup['num4']; ?> </td>
          <td align="center"> <?php  echo $ft_sup['oth4']; ?></td>
          <td align="center"><?php  echo $ft_sup['su4']; ?></td>
    </tr>
    <?php
		}
		if($sup_head['oth5'] != "")
		{
	?> 
    <tr> 
   	  <td colspan="2"> <?php echo $sup_head['oth5'];  ?></td>
         <td colspan="1" align="center" valign="middle"><?php  echo $ft_sup['num5']; ?> </td>
          <td align="center"> <?php  echo $ft_sup['oth5']; ?></td>
          <td align="center"><?php  echo $ft_sup['su5']; ?></td>
    </tr>
    <?php
		}
		if($sup_head['oth6'] != "")
		{
	?>
     <tr style="background-color:#CCC"> 
   	   <td colspan="2"> <?php echo $sup_head['oth6'];  ?></td>
         <td colspan="1" align="center" valign="middle"><?php  echo $ft_sup['num6']; ?> </td>
          <td align="center"> <?php  echo $ft_sup['oth6']; ?></td>
          <td align="center"><?php  echo $ft_sup['su6']; ?></td>
    </tr>
    <?php
		}
		if($sup_head['oth7'] != "")
		{
	?>
     <tr> 
   	   <td colspan="2"> <?php echo $sup_head['oth7'];  ?></td>
         <td colspan="1" align="center" valign="middle"><?php  echo $ft_sup['num7']; ?> </td>
          <td align="center"> <?php  echo $ft_sup['oth7']; ?></td>
          <td align="center"><?php  echo $ft_sup['su7']; ?></td>
    </tr>
    <?php
		}
		if($sup_head['oth8'] != "")
		{
	?>
     <tr> 
   	   <td colspan="2"> <?php echo $sup_head['oth8'];  ?></td>
         <td colspan="1" align="center" valign="middle"><?php  echo $ft_sup['num8']; ?> </td>
          <td align="center"><?php  echo $ft_sup['oth8']; ?> </td>
          <td align="center"><?php  echo $ft_sup['su8']; ?></td>
    </tr>
    <?php
		}
		if($sup_head['oth9'] != "")
		{
	?>
     <tr style="background-color:#CCC"> 
   	   <td colspan="2"> <?php echo $sup_head['oth9'];  ?></td>
         <td colspan="1" align="center" valign="middle"><?php  echo $ft_sup['num9']; ?></td>
          <td align="center"><?php  echo $ft_sup['oth9']; ?> </td>
          <td align="center"><?php  echo $ft_sup['su9']; ?></td>
    </tr>
    <?php
		}
		if($sup_head['oth10'] != "")
		{
	?>
     <tr> 
   	   <td colspan="2"> <?php echo $sup_head['oth10'];  ?></td>
         <td colspan="1" align="center" valign="middle"><?php  echo $ft_sup['num10']; ?> </td>
          <td align="center"><?php  echo $ft_sup['oth10']; ?> </td>
          <td align="center"><?php  echo $ft_sup['su10']; ?></td>
    </tr>
    <?php
		}
		if($sup_head['oth11'] != "")
		{
	?>
     <tr style="background-color:#CCC"> 
   	   <td colspan="2"> <?php echo $sup_head['oth11'];  ?></td>
         <td colspan="1" align="center" valign="middle"> <?php  echo $ft_sup['num11']; ?></td>
          <td align="center"><?php  echo $ft_sup['oth11']; ?> </td>
          <td align="center"><?php  echo $ft_sup['su11']; ?></td>
    </tr>
    <?php
		}
		if($sup_head['oth12'] != "")
		{
	?>
     <tr> 
    	 <td colspan="2"> <?php echo $sup_head['oth12'];  ?></td>
         <td colspan="1" align="center" valign="middle"> <?php  echo $ft_sup['num12']; ?></td>
          <td align="center"><?php  echo $ft_sup['oth12']; ?> </td>
          <td align="center"><?php  echo $ft_sup['su12']; ?></td>
    </tr>
    <?php
		}
		
	?>
    <tr> <td colspan="5">&nbsp; </td></tr>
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