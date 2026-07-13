<?php

	include_once("../connections/connection.php");	
	
	$staffno = $_GET['staff'];
	
		
	$query = mysql_query("SELECT staffid, lname, fname, mname, t1.address, t1.children, t1.doa, dob, t1.duration, last_school,
						t1.email, t1.gesid, t1.marital_status, t1.mobile, t1.phone,
						t1.qualification, t1.regid,  t1.roleid, t1.sex, t1.staffno, t1.title,
						t2.rank, t3.role,  t1.snnit, type, t1.nationid, idno, salary, t5.edname,
						fdate, dpost, lpromo, hus, location, pbirth, poti, t4.nation_name
						from schoolinfo.staff_tb as t1
						left JOIN schoolinfo.rank as t2 on t2.rankid = t1.rankid
						left JOIN schoolinfo.staff_role as t3 on t3.roleid = t1.roleid
						left JOIN schoolinfo.nation as t4 on t4.nationid =t1.nationid
						left JOIN schoolinfo.education as t5 on t5.education =t1.qualification
						WHERE staffid= '$staffno'") or die(mysql_error());
	
	$row = mysql_fetch_array($query);
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>Employee</title>



<link rel="stylesheet" type="text/css" href="../style/main.css" />
<link rel="stylesheet" type="text/css" href="../style/login_style.css" />
<link rel="stylesheet" type="text/css" href="../style/css/ui-lightness/jquery-ui-1.8.16.custom.css" />

<script type="text/javascript" src="../script/js/jquery-1.6.2.min.js" ></script>
<script type="text/javascript" src="../script/js/jquery-1.7.min.js" ></script>
<script type="text/javascript" src="../script/schooldata.js"> </script>
<script type="text/javascript" src="../script/js/jquery-ui-1.8.16.custom.min.js" ></script>




</head>

<body>
		
		<div id="container" class=" ui-widget ui-corner-all">
        
		 
                    
                    
                    
                  
                    <div id="content">  <!--begins  content-->
                     
                                <table border="0" id="left_first_table">
                                		
                   		    <tr>
                                        
                                        		
  
                                                <td class="main_content">
                                                	
                                                    
                                                    <table class="ui-corner-all" border="0" id='mid' style="margin-top:3%;">
                                                    
                                                    		<tr class="me">
                                                    		  <td class="ui-corner-top" colspan="3" style="padding:1%;">STAFF INFORMATION</td> </tr>
                                                            <tr>
                                                              <td colspan="3" style="color:#09C; font-weight:bold;"align="center">
                                                                Background
           Details
           <hr style="color:#2A1FFF" />
                                                              </td> 
                                                      </tr>
            <form name="frm" action="edit_staff_conf.php" method="post">
                                                             
      <tr>
       <td class="gred" >Title.</td> <td>
         <input type="text" name="title"  value="<?php  echo $row['title'] ?>" />
       </td>
       <td rowspan="6"><span style="color:#0C6;"><img src="viewpics.php?id=<?php echo $row['staffid'];?>" alt="Staff picture" 
                height="150" width="140" id="pics"/></span></td>         
        <tr>
           <td class="gred">Surname</td> <td>
             <input type='text' name="surname" size="35"   value="<?php  echo $row['lname'] ?>"/>
           </td>
           </tr>
       <tr>
     		<td class="gred">First Name</td> <td>
     		  <input type="text" name="fname" size="35"   value="<?php  echo $row['fname'] ?>"/>
   		  </td>
     		</tr>
    <tr>
      <td class="gred">Other Name(s)</td> <td>
        <input type='text' size="35" name="oname"   value="<?php  echo $row['mname'] ?>"/>
      </td>
      </tr>
      
      <tr>
         <td class="gred"> Date of Birth</td> <td>
           <input type="text" name="dob" id="date"  value="<?php  
		  		$dbdat = $row['dob'];
				$doy = substr($dbdat,0,4);
				$dom = substr($dbdat,5,2);
				$dod  = substr($dbdat,8,2);
				$ddat = $dom.'/'.$dod.'/'.$doy;
				echo $ddat;
		   ?>"/>
         </td>
         </tr>
         <tr>
      <td class="gred">Place of Birth</td> <td>
        <input type='text' size="50" name="pbirth" value="<?php  echo $row['pbirth'] ?>"/>
      </td>
      </tr>
       <tr>
        <td class="gred">
      Nationality</td>
        <td colspan="2"><select name="nation">
        <option value="<?php  echo $row['nationid'] ?>"> <?php  echo $row['nation_name']   ?> </option>
          <?php
		  	$nq = mysql_query("SELECT nationid, nation_name from schoolinfo.nation") or die(mysql_error());
			while($fq = mysql_fetch_array($nq))
		   { 	  
		  ?>
          <option value="<?php echo $fq['nationid'] ?>"> <?php  echo $fq['nation_name']   ?> </option>
          <?php
		  }
		  ?>
        </select>
          &nbsp; &nbsp;&nbsp;
          ID Type &nbsp;&nbsp;
          <select name="idtype">
          <option value="<?php  echo $row['type'] ?>"> <?php  echo $row['type']   ?> </option>
          <?php
		  	$nq = mysql_query("SELECT ntype from schoolinfo.idtype") or die(mysql_error());
			while($fq = mysql_fetch_array($nq))
		   { 	  
		  ?>
          <option value="<?php echo $fq['ntype'] ?>"> <?php  echo $fq['ntype']   ?> </option>
          <?php
		  }
		  ?>
        </select>
          &nbsp;&nbsp; &nbsp;&nbsp;
         ID Number
         &nbsp;&nbsp;
         <input type = "text" size = "20" name = "idnum" value="<?php  echo $row['idno'] ?>"/>
          </td>
      </tr>
      
       <tr>
         <td class="gred">Gender</td> <td colspan="2"><input type="text"  name="sex" value="<?php  echo $row['sex'] ?>" />
         </td></tr>
         <tr> 
         	<td class="gred"> 
            Marital Status
            </td>
            <td colspan="2">
            <select name="marital" required = "required">
               <option value="<?php  echo $row['marital_status'] ?>"> <?php  echo $row['marital_status'] ?> </option>
               <option value="Single"> Single</option>
               <option value="Married"> Married</option>
               <option value="Divorced ">Divorced  </option>
               </select>
           
            &nbsp; &nbsp;&nbsp;&nbsp;No. of Children
             <select name="children">
               <option value="<?php  echo $row['children'] ?>"> <?php  echo $row['children'] ?></option>
               <option value="0"> NILL</option>
               <option value="1"> 1</option>
               <option value="2"> 2</option>
               <option value="3"> 3</option>
               <option value="4"> 4</option>
               <option value="5"> 5</option>
               <option value="6"> 6</option>
               </select>
            
            </td>
         
         </tr>
       
        <tr>
         <td style="color:#09C; font-weight:bold;" colspan="3" align="center"> 
         Professional
           Details
           <hr style="color:#2A1FFF" />
         </td>
         </tr> 
         
      <tr>
       <td class="gred">Role:</td> <td colspan="2">
         <select name="role" required = "required">
           <option value="<?php echo $row['roleid']; ?>"> <?php echo $row['role']; ?></option>
           
           <?php $role = mysql_query("SELECT roleid, role from schoolinfo.staff_role");
			while( $qurole = mysql_fetch_array($role))
			{
		  ?>
           <option value="<?php echo $qurole['roleid']; ?>"> <?php echo $qurole['role']; ?> </option>
           <?php
		  }
		  ?>
           </select>
         &nbsp; &nbsp;&nbsp;
         Rank
         <select name="rank" required = "required">
           <option value="<?php echo $row['rankid']; ?>"><?php echo $row['rank']; ?></option>
           
           <?php $role = mysql_query("SELECT rankid, rank from schoolinfo.rank");
			while( $qurole = mysql_fetch_array($role))
			{
		  ?>
           <option value="<?php echo $qurole['rankid']; ?>"> <?php echo $qurole['rank']; ?> </option>
           <?php
		  }
		  ?>
           </select>
       </td> </tr>  
       
       <tr>
       <td class="gred">Staff ID.</td> <td colspan="2">
         <input type="hidden" name="staff" size="25"  value="<?php  echo $row['staffid'] ?>"  />
         <input type="text" name="staffno" size="25"  value="<?php  echo $row['gesid'] ?>"  />
         &nbsp;&nbsp;
         Registration No.:
         <input type="text"  name="regid" value="<?php echo $row['regid']; ?>" />
         
       </td> </tr>
       
         <td class="gred">SNNIT</td> <td colspan = "2"><input type="text" name="snnit" size="25"  value="<?php  echo $row['snnit'] ?>"  />
          &nbsp;&nbsp;
        Salary Level: 
        <input type="text" name="salary" size="20"  value="<?php  echo $row['salary']   ?>"/> 
      
       </td>
               
             
      <tr>
         <td class="gred">Highest Qualification</td> <td colspan="2">
          
          <select name="qualifi" required = "required">
          	<option value="<?php echo $row['qualification']; ?>"> <?php echo $row['edname']; ?>  </option>
            <?php
				$qu_edu = mysql_query("SELECT education, edname from schoolinfo.education") or die(mysql_error());
				while($ft = mysql_fetch_array($qu_edu))
				{
			?>
              <option  value="<?php echo $ft['education']; ?>" > <?php  echo $ft['edname']; ?> </option>
              <?php
				}
			  ?>
          </select>
         
         </td></tr>
        
        <tr>
         <td class="gred"> First Appointment</td> <td colspan="2">
          <input type="text" name="fap"  id="date2" value="<?php  echo $row['fdate']   ?>"/>
          &nbsp; &nbsp;&nbsp;&nbsp;
          Date Posted to School
          <input type="text" name="dap"  id="date3" value="<?php  echo $row['dpost']   ?>"/></td></tr>
         <tr>
         <td class="gred"> Last Promotion</td> <td colspan="2">
          <input type="text" name="lap"  id="date4" value="<?php  echo $row['lpromo']   ?>"/>
          &nbsp; &nbsp;&nbsp;&nbsp;
    		Years in Current School
          <input type="text" name="duration"  size="5" value="<?php  echo $row['duration']   ?>"/></td></tr>
       <tr>
         <td class="gred">Potifolio</td> 
         <td colspan="2"><input type="text" name="poti" size="20" value="<?php  echo $row['poti']   ?>" /> </td></tr>
         <tr>
           <td style="color:#0C6;" align="right">&nbsp;</td>
         <td style="color:#09C; font-weight:bold;" colspan="3" align="center"> 
         Contact
           Details
           <hr style="color:#2A1FFF" />
         </td>
         </tr>
      <tr>
         <td class="gred"> Contact 1</td> <td colspan="2">
          <input type="text"  name="mobile" size="20"   value="<?php  echo $row['mobile'] ?>" /> 
          &nbsp; &nbsp;  Contact 2
			<input type="text" name="phone" size="20"  value="<?php  echo $row['phone'] ?>"/>
         </td></tr>
         <tr>
         <td class="gred"> House No</td> <td colspan="2">
          <input type="text" name="hus" size="20" value="<?php  echo $row['hus']   ?>"/> 
          &nbsp; &nbsp;
          Location
          <input type="text" name="location" size="20" value="location"/>
         </td></tr>
          <tr>
         <td class="gred"> Permanent  Address
         
         </td> <td colspan="2">
          <textarea rows="3" cols="50" name="address">
          <?php echo $row['address']; ?>
         </textarea>
         </td></tr>
            <tr>
         <td class="gred"> E-mail</td> <td colspan="2">
          <input type="text" name="email"  size="50"   value="<?php  echo $row['email'] ?>"/>
         </td></tr>
         
                                                            <tr id='bgg'><td></td> <td><input type='submit' class="ui-corner-all" id='send' name="send"  value='send'/></td> <td></td></tr>
                                                          
           
           </form>
                                                    </table>
                                                
                                                
                                                
                                                
                                               
                                                
                                                
                                                
                                                
                                                
                                                
                                                
                                                
</td>
                                                
                                                
    
                                        
                                        </tr>
                      </table>
                                
                                
                                
                                  
                               
          </div><!--ends main content -->
                    
                    
        
        			
                    
                    <div id="footer_top"></div>
                  
        
        
        </div>
	<?php
	
	mysql_close($schoolcon);
	?>		
</body>
</html>