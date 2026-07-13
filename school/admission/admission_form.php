<?php

include_once("../connections/connection.php");

	$adno = $_POST['adno'];
	
	if($adno =='')
	{
		header("Location : admission_form1.php"); exit;
	}
	$qu_year1 = mysql_query("SELECT * from schoolassess.current_session");
		$rw_year1 = mysql_fetch_assoc($qu_year1);
		$yr1 = $rw_year1['year'];
	
		function genRegno()
	{
		$qu_year = mysql_query("SELECT * from schoolassess.current_session") or die(mysql_error());
		$rw_year = mysql_fetch_assoc($qu_year);
		$yr = $rw_year['session'];
		$year = substr($yr,0,4);
		
		$rs ="SELECT max(admission_no) as id from schoolinfo.admis_form
			where admission_no like '$year%'";
		$qu = mysql_query($rs);
		$rw =mysql_fetch_array($qu);
		$admission = substr($rw['id'],5,4);
		
		if($admission =='')
		{
			$id = $year . "P0001"; 
		}
		else
		{
			$admission = $admission+1;
			
			if(strlen($admission) ==1)
			{
				$id = $year. "P000".$admission ;
			}
			else if (strlen($admission) == 2)
			{
				$id = $year . "P00".$admission ;
			}
			else if (strlen($admission) == 3)
			{
				$id = $year . "P0".$admission ;
			}
			else if (strlen($admission) == 4)
			{
				$id = $year . "P".$admission ;
			}
		 
		}
		return $id;	
	}
	
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>St Francis' - Admission Form</title>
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
	for($a = 0; $a < $adno; $a++)
	{

?>
<table width="98%" border="0" cellpadding="0" cellspacing="0">
  <tr>
    <th width="19%" rowspan="6" align="left" scope="col"><img src="../image/Jasikan Logo Logo 2.JPG" alt="school logo" height="100" width="110" /></th>
    <th colspan="2" class="st" scope="col">JASIKAN ST. FRANCIS' COMPLEX SCHOOL</th>
  </tr>
  <tr>
  <td colspan="2" style="font-size:14px; ">&nbsp;&nbsp;&nbsp;&nbsp;  ( CRÈCHE / NURSRY / KINDERGARTEN / PRIMARY / J. H. S )</td>
  </tr>
  <tr>
    <td width="34%"><span class="bhed">P. O. Box 136</span></td>
    <td width="47%"><span class="bhed">Tel:  +233-242911808</span></td>
  </tr>
  <tr>
    <td><span class="bhed">Jasikan-Buem</span></td>
    <td><span class="bhed">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;   +233-246504604</span></td>
  </tr>
  <tr>
    <td><span class="bhed">V/R, Ghana</span></td>
    <td><span class="bhed">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;  +233-243404027</span></td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td><span class="bhed">E-mail: jasikanstfrancis@yahoo.com</span></td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td colspan="2">&nbsp;</td>
  </tr>
  <tr class="ft">
    <td bgcolor="#000066">&nbsp;</td>
    <td bgcolor="#000066">&nbsp;</td>
    <td bgcolor="#000066">Admission No.:<?php  $admin_no =  genRegno();
								echo $admin_no;
		$insert_adm = mysql_query("insert into schoolinfo.admis_form
								(admission_no)
								values('$admin_no')");
	 ?></td>
  </tr>
  <tr class="ft">
    <td bgcolor="#000066">&nbsp;</td>
    <td bgcolor="#000066">&nbsp;</td>
    <td bgcolor="#000066">Academic Year: <?php echo $yr1; ?></td>
  </tr>
  <tr class="ad">
    <td colspan="3">ADMISSION FORM</td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
  </tr>
  <tr>
    <td colspan="3"><span class="bod">Surname :</span>&nbsp;&nbsp;...................................................................................................................................................................</td>
  </tr>
   <tr>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
  </tr>
   <tr>
    <td colspan="3"><span class="bod">First Name</span> :&nbsp;&nbsp;................................................................................................................................................................</td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
  </tr>
   <tr>
    <td colspan="3"><span class="bod">Other Name(s) :</span>&nbsp;&nbsp;............................................................................................................................................................</td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
  </tr>
   <tr>
    <td colspan="3"><span class="bod"> Date of Birth : .........................................................&nbsp;&nbsp;&nbsp; Gender : </span><span class="bod">Male [&nbsp; &nbsp;]  Female [&nbsp;&nbsp; ] &nbsp;&nbsp;&nbsp;  </span><span class="bod">Religion :</span>.........................................</td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
  </tr>
   <tr>
    <td colspan="3"><span class="bod">Former School</span> :&nbsp;&nbsp;..........................................................................................................................................................</td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
  </tr>
   <tr>
    <td colspan="3"><span class="bod">Former Class :</span>&nbsp;&nbsp;..............................................................................................................................................................</td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
  </tr>
   <tr>
    <td colspan="3"><span class="bod">Home Town : </span>&nbsp;&nbsp;..............................................................................................................................................................</td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
  </tr>
   <tr>
    <td colspan="3"><span class="bod">Region : ..........................................................................................................................</span><span class="bod">&nbsp;&nbsp;&nbsp; Nationality : ...........................................</span></td>
  </tr>
  
  <tr>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
  </tr>
  <tr>
    <td colspan="3"><span class="bod">Pupil's lives with : </span>&nbsp;&nbsp;......................................................................................... &nbsp;&nbsp; Residence: .....................................</td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
  </tr>
  <tr>
    <td colspan="3"><span class="bod">Relationship : .....................................................................................................................................................................................</span></td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
  </tr>
   <tr>
    <td colspan="3"><span class="bod">E-mail : </span>&nbsp;&nbsp;.....................................................................................................................................................................</td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
  </tr>
  <tr>
   
    <td align="center" colspan="3"><span style="font-size:14px; font-weight:bold; text-decoration:underline" >GUARDIAN'S INFORMATION</span></td>
    
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
  </tr>
  <tr>
    <td colspan="3"><span class="bod">Guardian's Name : </span>&nbsp;&nbsp;.....................................................................................................................................................</td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
  </tr>
  <tr>
    <td colspan="3"><span class="bod">Address: </span>&nbsp;&nbsp;..................................................................................................................................................................</td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
  </tr>
  <tr>
    <td colspan="3">...................................................................................................................................................................................</td>
  </tr>
   <tr>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
  </tr>
   <tr>
    <td colspan="3"><span class="bod">House No.: </span>&nbsp;&nbsp;................................................ &nbsp;&nbsp;E-mail : ..............................................................................................</td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
  </tr>
  <tr>
    <td colspan="3"><span class="bod">Mobile No. 1 : ................................................... </span><span class="bod">&nbsp;&nbsp;Mobile No. 2 : ................................... </span><span class="bod">&nbsp;&nbsp;Mobile No. 3 : ......................................</span></td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
  </tr>
 
  <tr>
    <td colspan="3"><span class="bod">Occupation : </span>&nbsp;&nbsp;......................................................<span class="bod">&nbsp;&nbsp;Highest Level of Education : </span>............................................................</td>
  </tr>
  
  <tr>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
  </tr>
  <tr>
    <td colspan="3"><span class="bod">Father's Name : </span>&nbsp;&nbsp;.........................................................................................................................................................</td>
  </tr>
  <tr>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
  </tr>
  <tr>
    <td colspan="3"><span class="bod">Mother's Name : </span>&nbsp;&nbsp;........................................................................................................................................................</td>
  </tr>
  
   <tr>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
    <td>&nbsp;</td>
  </tr>
</table>
	<br style="page-break-after:always" />
<div class="bod">
  <h2 align="center" style="text-decoration:underline"> DECLARATION</h2>
      	<ol>
        
        I Declare that I am the parent / guardian of the above named pupil / student and that I am responsible for the payment of 
        His or Her fees and bills from the day of enrollment.  
        
        </ol>
        <ol>
        I declare that before I withdraw  my ward from the school, I shall give a term's notice to the school in writing or pay 
        a full term's in lue of notice 
        </ol>
    <ol> 
    I agree that fees once paid are not refundable under any circumstances.
    </ol>
    
    <br /> <br /> 
    <div align="center"> ......................................................<br />
    					Signature of Guardian / Parent<br /><br />
                        Date : .........................................
                        
     </div>
     <br /> <br />
     <hr style="" />
</div>

<div class="bod">  
  <h3 align="center" style="text-decoration:underline"> FOR OFFICE USE ONLY</h3>
    Date Received : ........................................................................................................................................................................................ <br/><br />
    Date Enrolled : .........................................................................................................................................................................................<br /><br />
    Class/ Form : ............................................................................................................................................................................................<br /><br /><br /><br />
    
    <div align="center"> ......................................<br />
    	Headmaster's Signature
    </div>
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