<?php

include_once("../connections/connection.php");

	
	// get school details 
	$sch_query = mysql_query("SELECT * from schoolinfo.school_data where sid = 2");
	$sch_result = mysql_fetch_assoc($sch_query);
	
	$stff_qu = mysql_query ("SELECT title, lname, fname, mname, regid, dob, doa, snnit,rank, gesid, duration, qualification,
			last_school, children, spouse, sex, year, address,mobile, phone,type, 
			idno, salary, fdate, dpost, lpromo, hus, location, pbirth, poti, t2.nation_name, marital_status from schoolinfo.staff_tb  as t1 
			left JOIN schoolinfo.nation as t2 on t2.nationid = t1.nationid
			WHERE t1.transfer = 0 ") or die(mysql_error());
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>Staff Form</title>
<style type="text/css">
.st {
	font-weight: bold;
	font-size: 22px;
	text-align: left;
	color: #006;
}
.ft{
	color:#FFF;
	font-weight:bold;
	font-family:"Times New Roman", Times, serif;
	font-size:12px;
}
.bhed {
	font-size: 12px;
}
.bhed {
	font-family: "Times New Roman", Times, serif;
}
.ad {
	text-align: center;
	font-weight: bold;
	font-size: 14px;
	font-family: "Times New Roman", Times, serif;
	text-decoration:underline;
}
.bod {
	font-family: "Times New Roman", Times, serif;
	font-size: 14px;
	
	
}

</style>
</head>

<body>
<?php  
	while($a = mysql_fetch_array($stff_qu))
	{

?>
<table width="98%" border="0" cellpadding="0" cellspacing="0">
<tr class="ad">
		<td colspan="4" align="center">  <strong class="st">STAFF FORM </strong></td>
</tr>
  <tr>
    <th width="19%" rowspan="6" align="right" scope="col"><img src="../image/sch_logo.jpg" alt="school logo" height="90" width="80" /></th>
    <th colspan="3" class="st" scope="col"><?php echo $sch_result['school_name']; ?></th>
  </tr>
  <tr>
  <td colspan="3" style="font-size:14px; ">&nbsp;</td>
  </tr>
  <tr>
    <td width="34%" colspan="2"><span class="bhed"><?php echo  $sch_result['address']; ?></span></td>
    <td width="47%"><span class="bhed">Tel:  <?php echo  $sch_result['tel']; ?></span></td>
  </tr>
  <tr>
    <td colspan="2"><span class="bhed"><?php echo $sch_result['town']; ?></span></td>
    <td><span class="bhed">&nbsp;</span></td>
  </tr>
  <tr>
    <td colspan="2">&nbsp;</td>
    <td><span class="bhed">&nbsp;E-mail: <?php echo $sch_result['email']; ?></span></td>
  </tr>
  <tr>
    <td colspan="2">&nbsp;</td>
    <td>&nbsp;</td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td colspan="3">&nbsp;</td>
  </tr>
  <tr class="ad">
    <td colspan="4">Personal Information</td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td colspan="2">&nbsp;</td>
    <td>&nbsp;</td>
  </tr>
  <tr>
    <td><span class="bod"><strong>Title :</strong> <?php echo  $a['title'];   ?></span></td>
    <td colspan="2"><span class="bod"><strong>Surname :</strong></span>&nbsp;&nbsp;<?php echo  $a['lname'];   ?></td>
    <td><strong>First Name :</strong> <?php echo  $a['fname'];   ?></td>
  </tr>
   <tr>
    <td>&nbsp;</td>
    <td colspan="2">&nbsp;</td>
    <td>&nbsp;</td>
  </tr>
   <tr>
    <td colspan="3"><span class="bod"><strong>Other Name(s) :</strong></span>&nbsp;<?php echo  $a['mname'];   ?></td>
    <td><strong><span class="bod">Gender : <?php $s =  $a['sex'];
								if ($s == 'M')
								{  echo "Male"; }
								else { echo  "Female";}
											
	   ?></span></strong></td>
  </tr>
  <tr>
    <td><span class="bod"> </span></td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
  </tr>
   <tr>
    <td colspan="3"><span class="bod"><strong>Date of Birth :</strong>
<?php
    $dbdat = $a['dob'];
				$doy = substr($dbdat,0,4);
				$dom = substr($dbdat,5,2);
				$dod  = substr($dbdat,8,2);
				
				$ddat = $dom.'/'.$dod.'/'.$doy;
				echo $ddat;
				?>
    </span></td>
    <td><span class="bod"><strong>Nationality: </strong><?php echo  $a['nation_name'];   ?></span></td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td colspan="2">&nbsp;</td>
    <td>&nbsp;</td>
  </tr>
   <tr>
    <td colspan="3"><span class="bod"> <strong>Place of Birth :</strong> <?php echo  $a['pbirth'];   ?>.&nbsp;&nbsp;&nbsp;</span><span class="bod">&nbsp;&nbsp;&nbsp;  </span></td>
    <td><span class="bod"><strong>Region :</strong> <?php echo  $a['mname'];   ?></span></td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td colspan="2">&nbsp;</td>
    <td>&nbsp;</td>
  </tr>
   <tr>
    <td colspan="3"><span class="bod"><strong>Hometown</strong></span><strong> :</strong>&nbsp;&nbsp;<?php   ?></td>
    <td><strong>Region :</strong> <?php    ?></td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td colspan="2">&nbsp;</td>
    <td>&nbsp;</td>
  </tr>
   <tr>
    <td colspan="3"><span class="bod"><strong>Marital Status :</strong></span><strong>&nbsp;</strong>&nbsp;<?php echo  $a['marital_status'];   ?></td>
    <td><strong>Number of Cildren :</strong> <?php echo  $a['children'];   ?></td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td colspan="2">&nbsp;</td>
    <td>&nbsp;</td>
  </tr>
   <tr>
    <td colspan="3"><span class="bod"><strong>Religion : </strong></span>&nbsp;</td>
    <td><strong>Denomination : </strong></td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td colspan="2">&nbsp;</td>
    <td>&nbsp;</td>
  </tr>
   <tr>
    <td colspan="3"><span class="bod"><strong>ID Type :</strong></span>&nbsp;<?php echo  $a['type'];   ?></td>
    <td><strong>ID Number :</strong> <?php echo  $a['idno'];   ?></td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td colspan="2">&nbsp;</td>
    <td>&nbsp;</td>
  </tr>
  <tr>
   
    <td align="center" colspan="4"><span style="font-size:14px; font-weight:bold; text-decoration:underline" >Academic Information</span></td>
    
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td colspan="2">&nbsp;</td>
    <td>&nbsp;</td>
  </tr>
  <tr>
    <td colspan="4"><span class="bod"><table width="100%" border="1" cellpadding="0" cellspacing="0" style="font-size:12px; font-weight:bold">
      <tr>
        <td width="49%" align="center">Institution</td>
        <td colspan="2" align="center">Years</td>
        <td width="20%" align="center">Qualification</td>
      </tr>
      <tr>
        <td><br />&nbsp;</td>
        <td width="15%" align="center">From</td>
        <td width="16%" align="center">To</td>
        <td>&nbsp;</td>
      </tr>
      <tr>
        <td><?php echo  $a['last_school'];   ?></td>
        <td>&nbsp;</td>
        <td>&nbsp;</td>
        <td><?php echo  $a['qualification'];   ?></td>
      </tr>
      <tr>
        <td><br />&nbsp;</td>
        <td>&nbsp;</td>
        <td>&nbsp;</td>
        <td>&nbsp;</td>
      </tr>
    </table></td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td colspan="2">&nbsp;</td>
    <td>&nbsp;</td>
  </tr>
  <tr>
    <td colspan="4" align="center"><span class="bod"><span style="font-size:14px; font-weight:bold; text-decoration:underline" >Professional Information</span></td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td colspan="2">&nbsp;</td>
    <td>&nbsp;</td>
  </tr>
  <tr>
    <td colspan="2">Staff ID : <?php echo  $a['gesid'];   ?></td>
    <td>Registed No. :  <?php echo  $a['regid'];   ?></td>
    <td> Current Rank : <?php echo  $a['rank'];   ?></td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td colspan="2">&nbsp;</td>
    <td>&nbsp;</td>
  </tr>
  <tr>
    <td>SNNIT No. : <?php echo  $a['snnit'];   ?></td>
    <td>&nbsp;</td>
    <td>Salarty Level : <?php echo  $a['salary'];   ?></td>
    <td> Portifolio : <?php echo  $a['poti'];   ?></td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td colspan="2">&nbsp;</td>
    <td>&nbsp;</td>
  </tr>
 
  <tr>
    <td colspan="3">Trade Union : </td>
    <td>Membership No. </td>
  </tr>
  
  <tr>
    <td>&nbsp;</td>
    <td colspan="2">&nbsp;</td>
    <td>&nbsp;</td>
  </tr>
  <tr align="center">
    <td colspan="4"><strong><span class="bod">Employment History </span></strong></td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td colspan="2">&nbsp;</td>
    <td>&nbsp;</td>
  </tr>
  <tr>
    <td colspan="3">Date of first apointment: </td>
    <td> Date of confirmation: </td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td colspan="2">&nbsp;</td>
    <td>&nbsp;</td>
  </tr>
  <tr>
    <td colspan="4">
    	<table width="100%" border="1" cellpadding="0" cellspacing="0" style="font-size:12px; font-weight:bold">
      <tr>
        <td width="49%" align="center"><br />
          &nbsp;Station /School</td>
        <td width="15%" align="center">Date of posting</td>
        <td width="16%" align="center">No. of years</td>
        <td width="20%">Reason for leaving </td>
      </tr>
      <tr>
        <td><?php echo  $a['last_school'];   ?></td>
        <td>&nbsp;</td>
        <td>&nbsp;</td>
        <td><?php echo  $a['qualification'];   ?></td>
      </tr>
      <tr>
        <td><br />&nbsp;</td>
        <td>&nbsp;</td>
        <td>&nbsp;</td>
        <td>&nbsp;</td>
      </tr>
    </table>
    
    </td>
  </tr>
  
   <tr>
     <td>&nbsp;</td>
     <td colspan="2">&nbsp;</td>
     <td>&nbsp;</td>
   </tr>
   <tr>
     <td colspan="4" align="center"><strong>Ranks and Promotions </strong></td>
   </tr>
   <tr>
     <td>&nbsp;</td>
     <td colspan="2">&nbsp;</td>
     <td>&nbsp;</td>
   </tr>
   <tr>
    <td>&nbsp;</td>
    <td colspan="2">&nbsp;</td>
    <td>&nbsp;</td>
  </tr>
  <tr>
    <td colspan="4"></td>
  </tr>
</table>
	<br style="page-break-after:always" />
<div class="bod">
  <h2 align="center" style="text-decoration:underline"> GENERAL RULES OF THE SCHOOL</h2>
      	<ol>
        
          <em><strong>As a student of JHS Complex, I will obey all my teachers and follow all instructions and directives given by the school authorities, 		since my teachers are my second parents. </strong></em><strong></strong>
      	</ol>
        <ol>
        I will be punctual and regular at school. I will appear neat at all times.
        </ol>
    <ol> 
   		I will take active part in all activities in the school (Academic Work and extra curriculum Activities)
    </ol>
    <ol> 
   		I will always be at the right place at the right time to perform my duties efficiently.
    </ol>
    <ol> 
   		I will never fight, quarrel or insult anybody in the school. I will also avoid any form of gossip in the school.
    </ol>
    <ol> 
   		I will never steal my fellow student's property or any school property.
    </ol>
    <ol> 
   		I will always observe the culture of maintenance in the school by helping to put things at their right position.
    </ol>
     <ol> 
   		I will show respect to everybody from the youngest to the oldest, be the prefect or an ordinary member of the school.
    </ol>
     <ol> 
   		I will never run away from classes or escape from any examinations conducted in the school. 
    </ol>
     <ol> 
   		I will always help to maintain discipline in class by avoiding noise making, observing silence hour as well as carrying out the golden rules.
    </ol>
     <ol> 
   		I will join at least one of the school clubs and contribute towards its success.
    </ol>
    
    <br /> <br /> 
    
    
</div>

<div class="bod">  
<h3 align="center" style="text-decoration:underline"> VIOLATION OF RULES / PUNISHMENT</h3>
   <em><strong>If I break any of the rules, I submit myself to any form of punishment to be meted out to me by the school authorities. </strong></em><br/><br /><br />
    Name of Student :  ..................................................................................................................................................................................<br /><br /><br />
    Signature : ..................................................................................... Date :  .............................................................................................<br /><br /><br />
   Name of Parent / Guardian : ...................................................................................................................................................................<br /><br />
   <br />
    Signature : ..................................................................................... Date :  ..............................................................................................<br />
    <br /><br /><br />
     
<div class="bod" style="border:dashed">  
  <h3 align="center" ><br/>
    I certify that the inorfmation given about me are correct. <br />
    <br /><br />
    
    </h3><div align="center"> ......................................<br />
    	 Signature
    of teacher</div>
</div>  
   
<br style="page-break-after:always" />
<?php
}
?>

</body>

<?php
	
	mysql_close($schoolcon);
	?>	
</html>